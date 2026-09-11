import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import {
  Select,
  SelectItem,
  SelectGroup,
  SelectTrigger,
  SelectValue,
  SelectContent,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";

export default function Home() {
  return (
    <>
    {/*Header secundário da página com botoes referentes a página*/}
      <header className="bg-zinc-900 text-white shadow-md">
        <div className="flex justify-between p-4 items-center">
          <div>
            {" "}
            {/*Botão de adicionar produto abre o Dialog para cadastro*/}
            <Dialog>
              <DialogTrigger
                render={
                  <Button variant="outline" className="w-full">
                    Adicionar Produto
                  </Button>
                }
              ></DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <FieldTitle>Adicionar Produto</FieldTitle>
                  <FieldDescription>
                    Adicione um novo produto ao seu catálogo.
                  </FieldDescription>
                </DialogHeader>
                <FieldGroup>
                  <Field className="grid gap-2">
                    <FieldLabel htmlFor="name" className="grid gap-2">
                      Nome
                      <Input
                        id="name"
                        type="text"
                        className="col-span-3"
                        placeholder="Coxinha"
                      />
                    </FieldLabel>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="description" className="grid gap-2">
                      Descrição
                      <Input
                        id="description"
                        type="text"
                        className="col-span-3"
                        placeholder="Deliciosa coxinha de frango"
                      />
                    </FieldLabel>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="price" className="grid gap-2">
                      Preço
                      <Input
                        id="price"
                        type="float"
                        step="0,01"
                        className="col-span-3"
                        placeholder="0,00"
                      />
                    </FieldLabel>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="price" className="grid gap-2">
                      Unidade de Medida
                      <Select id="unit">
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Selecione a unidade de medida" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="UN">Unidade</SelectItem>
                            <SelectItem value="KG">Quilo</SelectItem>
                            <SelectItem value="LT">Litro</SelectItem>
                            <SelectItem value="CX">Caixa</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FieldLabel>
                  </Field>
                </FieldGroup>
                <DialogFooter>
                  <Button type="submit">Adicionar</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </header>
      {/*Lista de produtos cadastrados no sistema*/}
      <div>
        <h1>Produtos</h1>
      </div>
    </>
  );
}
